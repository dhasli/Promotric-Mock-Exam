import json,random
u=json.load(open('clean_questions.json'))
label={'4_5825433103283259333_054604.pdf':'PDF 1 (4_5825433103283259333_054604)','null_054817.pdf':'PDF 2 (null_054817)',
       'New_Final_Revision_DEC_12019_-_054718.pdf':'PDF 3 (New_Final_Revision_DEC_12019)','EMS_Final_Exam_July_054525.pdf':'PDF 4 (EMS_Final_Exam_July)'}
random.seed(2026)
random.shuffle(u)
n=len(u)//50
exams=[]
for i in range(n):
    qs=[]
    for q in u[i*50:(i+1)*50]:
        qs.append(dict(q=q['stem'],o=[o['t'] for o in q['options']],l=[o['l'] for o in q['options']],a=ord(q['answer'])-65,s=f"{label[q['src']]}, page {q['page']}, Q{q['num']}"))
    exams.append(dict(id=i+1,title=f"Mock Exam {i+1:02d}",questions=qs))
left=u[n*50:]
js='window.EXAMS='+json.dumps(exams,ensure_ascii=False,separators=(',',':'))+';\n'
open('/home/claude/site/data/exams.js','w',encoding='utf-8').write(js)
json.dump(left,open('/home/claude/work/unused_questions.json','w'),indent=1)
print(n,'exams;',len(left),'unused;',len(js)//1024,'KB')
